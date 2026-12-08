unit UnitClientes.Model;

interface
uses
	UnitPortalORM.Model;

type
	[TRecursoServidor('/usuarios')]
	[TNomeTabela('CLIENTES', 'CLI_CODIGO')]  
	TClientes = class(TTabela)
  private
    Fcodigo: integer;
    Fnome: string;
    Femail: string;
    Ftelefone: string;
    Fendereco: string;
  published
    [TCampo('CLI_CODIGO', 'INTEGER NOT NULL PRIMARY KEY')]
  	property codigo: integer read Fcodigo write Fcodigo;
    [TCampo('CLI_NOME', 'VARCHAR(200)')]
    property nome: string read Fnome write Fnome;
    [TCampo('CLI_EMAIL', 'VARCHAR(200)')]
    property email: string read Femail write Femail;
    [TCampo('CLI_FONE', 'VARCHAR(20)')]
    property telefone: string read Ftelefone write Ftelefone;
    [TCampo('CLI_ENDERECO', 'VARCHAR(200)')]
    property endereco: string read Fendereco write Fendereco;
  end;

implementation

end.
